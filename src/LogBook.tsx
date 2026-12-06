import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {Bookmark, CalendarDays, Check, Minus, ScanLine, Search} from "lucide-react";
import { BookPicker } from "./FindBooks";
import { Cover, hue } from "./UI";
import { message, type Entry, type Library } from "./types";

type CarouselProps = {
  books: Entry[]; selected: Entry; logged: string[]; select: (id: string) => void; find: () => void;
};

function BookCarousel({books, selected, logged, select, find}: CarouselProps) {
  const lane = useRef<HTMLDivElement>(null), stride = useRef(0);
  const programmatic = useRef<number | null>(null), frame = useRef(0);
  const drag = useRef<{x:number; left:number; moved:boolean} | null>(null);
  const current = useRef({books, selected, select});
  current.current = {books, selected, select};
  const order = books.map(book => book.isbn).join(",");
  const index = books.findIndex(book => book.isbn === selected.isbn);
  const multiple = books.length > 1;

  useLayoutEffect(() => {
    const el = lane.current!;
    const align = () => {
      const first = el.firstElementChild;
      if (!first) return;
      stride.current = parseFloat(getComputedStyle(first).width) + (parseFloat(getComputedStyle(el).columnGap) || 0);
      const {books, selected} = current.current;
      const index = Math.max(0,books.findIndex(book => book.isbn === selected.isbn));
      programmatic.current = null;
      el.scrollLeft = index * stride.current;
    };
    align();
    const observer = new ResizeObserver(align);observer.observe(el);
    return () => {observer.disconnect();cancelAnimationFrame(frame.current);frame.current=0;};
  },[order]);

  function go(position: number, smooth = true) {
    const next = Math.max(0,Math.min(books.length-1,position));
    programmatic.current = next;
    select(books[next].isbn);
    const animate = smooth && document.documentElement.dataset.motion !== "off" && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    lane.current?.scrollTo({left:stride.current*next,behavior:animate ? "smooth" : "instant"});
  }
  function syncPosition() {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const el = lane.current, size = stride.current;
      if (!el || !size || drag.current?.moved) return;
      const {books,selected,select} = current.current;
      const next = Math.max(0,Math.min(books.length-1,Math.round(el.scrollLeft/size)));
      if (programmatic.current !== null) {
        if (Math.abs(el.scrollLeft - size*programmatic.current) < 2) programmatic.current = null;
        else return;
      }
      if (books[next].isbn !== selected.isbn) select(books[next].isbn);
    });
  }
  return <>
    {multiple&&<button className="log-search-button" aria-label="Search your books" onClick={find}><Search size={19}/><span>Search your books</span><small>{books.length}</small></button>}
    <div className={"log-lane"+(multiple?"":" solo")} ref={lane} role="region" aria-label="Book selection"
      aria-roledescription={multiple?"carousel":undefined} tabIndex={multiple?0:undefined}
      onScroll={syncPosition} onWheel={()=>{programmatic.current=null;}}
      onKeyDown={e=>{
        if (!multiple) return;
        const position = {ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:books.length-1}[e.key];
        if (position !== undefined) {e.preventDefault();go(position);}
      }}
      onPointerDown={e=>{
        programmatic.current=null;
        if (multiple && e.pointerType==="mouse" && e.button===0) drag.current={x:e.clientX,left:e.currentTarget.scrollLeft,moved:false};
      }}
      onPointerMove={e=>{
        const pointer=drag.current;
        if (!pointer || e.pointerType!=="mouse" || e.buttons!==1) return;
        const delta=pointer.x-e.clientX;
        if (!pointer.moved && Math.abs(delta)<5) return;
        if (!pointer.moved) {pointer.moved=true;e.currentTarget.setPointerCapture(e.pointerId);e.currentTarget.classList.add("dragging");}
        e.currentTarget.scrollLeft=pointer.left+delta;
      }}
      onPointerUp={e=>{
        const pointer=drag.current;drag.current=null;
        if (!pointer?.moved) return;
        const el=e.currentTarget,delta=pointer.x-e.clientX,from=Math.round(pointer.left/stride.current);
        el.classList.remove("dragging");
        const distance=Math.round(delta/stride.current) || (Math.abs(delta)>32?Math.sign(delta):0);
        go(from+distance);
      }}
      onPointerCancel={e=>{if (drag.current?.moved) {e.currentTarget.classList.remove("dragging");syncPosition();}drag.current=null;}}>
      {books.map((book,i)=><article key={book.isbn} className={"log-card "+hue(book)} aria-hidden={i!==index}
        role="group" aria-roledescription={multiple?"slide":undefined} aria-label={book.title}>
        {(!multiple||Math.abs(i-index)<=3)&&<><div className="log-cover"><Cover book={book} lazy={multiple&&i!==index}/></div>
        <div className="log-book-copy"><h3>{book.title}</h3><p>{book.author}</p>
          <small>{logged.includes(book.isbn)?<><Check size={13}/>Logged this day</>:book.currentPage?<><Bookmark size={13}/>Page {book.currentPage}{book.totalPages?" of "+book.totalPages:""}</>:book.status}</small>
        </div></>}
      </article>)}
    </div>
    {multiple && <div className="log-controls">
      <span className="log-position" aria-live="polite" aria-atomic="true">{index+1} <span>of {books.length}</span><span className="sr-only"> · {selected.title}</span></span>
      <span className="swipe-hint">Swipe to choose</span>
    </div>}
  </>;
}

export function LogBook({day,preselected,library,commit,scan,choosing,choose}: {
  day:string; preselected?:string; library:Library; commit:(id:string,remove:boolean)=>Promise<void>; scan:()=>void;
  choosing:boolean; choose:(visible:boolean)=>void;
}) {
  const books=useMemo(()=>[...library.books].sort((a,b)=>Number(b.status==="Reading")-Number(a.status==="Reading")||
    Number(b.owned)-Number(a.owned)||a.title.localeCompare(b.title)),[library.books]);
  const logged=library.activity[day]??[];
  const [id,setId]=useState(()=>preselected||books.find(book=>!logged.includes(book.isbn))?.isbn||books[0]?.isbn||"");
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const selected=books.find(book=>book.isbn===id)??books[0],done=selected&&logged.includes(selected.isbn);
  if (choosing) return <div className="log-finder" onKeyDown={e=>{if(e.key==="Escape"){e.preventDefault();choose(false);}}}>
    <button className="quiet" onClick={()=>choose(false)}>Back to cards</button>
    <BookPicker autoFocus heading="Search your books" books={books} pick={book=>{setId(book.isbn);choose(false);}}/>
  </div>;
  return <div className="reading-log-sheet">
    <div className="log-date"><CalendarDays size={14}/><time dateTime={day}>{new Date(day+"T12:00:00").toLocaleDateString(undefined,{weekday:"long",month:"short",day:"numeric"})}</time></div>
    <h2 id="dialog-title">Reading log</h2>
    {selected ? <>
      <BookCarousel books={books} selected={selected} logged={logged} select={setId} find={()=>choose(true)}/>
      {error&&<p role="alert" className="notice">{error}</p>}
      <button className={(done?"secondary":"primary")+" full log-submit"} disabled={busy} onClick={async()=>{
        if (busy) return;setBusy(true);setError("");
        try {await commit(selected.isbn,done);}catch(e){setError(message(e));}finally{setBusy(false);}
      }}>{done?<Minus/>:<Check/>}{busy?"Saving…":done?"Remove reading log":"Log reading"}</button>
    </>:<><p className="lead">Save a book to log a reading day.</p><button className="primary" onClick={scan}><ScanLine/>Scan a book</button></>}
  </div>;
}
