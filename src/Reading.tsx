import {useState,type CSSProperties} from 'react'
import {AnimatePresence,motion} from 'motion/react'
import {BookOpen, Check, Flame, LibraryBig, ScanLine, Search, Target} from 'lucide-react';
import {dateKey,daysBack,haptic,message,type Entry,type Library,type Preferences} from './types'
import {Dial,colors} from './Identity'
import {streak} from './core'
import {Cover} from './UI'
import {Bookmark, BookCheck, NotebookPen} from 'lucide-react';
import {byPriority,readingQueue} from './shelf'
const dayText=(key:string,options:Intl.DateTimeFormatOptions)=>new Date(key+'T12:00:00').toLocaleDateString(undefined,options)
function dayOffset(day:Date,offset:number){return new Date(day.getFullYear(),day.getMonth(),day.getDate()+offset,12)}
export function WeekCard({library,now,prefs,log}:{library:Library;now:Date;prefs:Preferences;log:(key:string)=>void}){
 const [offset,O]=useState(0), monday=dayOffset(now,-((now.getDay()+6)%7)+offset*7)
 const days=Array.from({length:7},(_,i)=>dayOffset(monday,i)),today=dateKey(now)
 const count=days.filter(d=>library.activity[dateKey(d)]?.length).length
 return <section className="week-card panel"><header><span className="section-label"><Target size={16}/>Weekly goal</span><div className="week-nav"><button className="round small" aria-label="Previous week" onClick={()=>O(v=>v-1)}>Prev</button><button className="round small" disabled={offset===0} aria-label="Next week" onClick={()=>O(v=>v+1)}>Next</button></div></header>
 <div className="week-summary"><div className="week-figure"><motion.b key={count+':'+offset} initial={{y:6}} animate={{y:0}}>{count}</motion.b><span> / {prefs.goal}</span><small>reading days</small></div><Dial value={count} max={prefs.goal} accent={colors[prefs.accent]} reduce={!prefs.motion}/></div>
 <div className="week-pills" key={offset}>{days.map((d,i)=>{const day=dateKey(d),done=!!library.activity[day]?.length;return <button key={day} disabled={day>today} aria-label={day+(done?' · reading logged':' · log reading')} title={day} className={(done?'done ':'')+(day===today?'today':'')} onClick={()=>log(day)}><span>{d.toLocaleDateString('en',{weekday:'narrow'})}</span><i>{done?<Check size={15}/>:d.getDate()}</i></button>})}</div>
 <footer><Flame size={15}/><strong>{streak(library.activity,today)} day streak</strong><span>{monday.toLocaleDateString('en',{month:'short',day:'numeric'})} – {days[6].getMonth()===monday.getMonth()?days[6].getDate():days[6].toLocaleDateString('en',{month:'short',day:'numeric'})}</span></footer></section>
}
function ScanGlyph(){return <div className="scan-sculpt" aria-hidden="true"><i/><i/><i/><div className="scan-plate"><div className="mini-code"/><ScanLine/></div></div>}
type DeskProps = {
  library: Library; now: Date; prefs: Preferences; selected: string;
  open: (book: Entry, notes?: boolean) => void; scan: () => void; browse: () => void;
  log: (day: string, isbn?: string) => void; shelf: (filter: string) => void;
  quickLog: (isbn: string) => Promise<void>; acquire: (book: Entry) => Promise<void>;
  updatePage: (book: Entry) => void; choose: () => void;
};
export function HomeHero({library,scan,browse,check}:{library:Library;scan:()=>void;browse:()=>void;check:(q:string)=>void}){
  const [q,setQ]=useState("")
  const owned=library.books.filter(b=>b.owned).length
  const wish=library.books.filter(b=>!b.owned&&b.want).sort((x,y)=>y.priority-x.priority||y.added-x.added)
  const lent=library.books.filter(b=>b.lentTo).length
  return <section className="home-hero panel">
    <button className="hero-scan" onClick={scan} aria-label="Scan a book ISBN">
      <span className="hero-frame tl"/><span className="hero-frame tr"/><span className="hero-frame bl"/><span className="hero-frame br"/>
      <span className="hero-sweep" aria-hidden="true"/>
      <ScanLine size={44} className="hero-icon"/>
      <span><b>Scan a book</b><small>Point at the ISBN on the back cover</small></span>
    </button>
    <form className="hero-check" onSubmit={e=>{e.preventDefault();if(q.trim())check(q.trim())}}>
      <Search size={17}/>
      <input type="search" aria-label="Check a title or author" placeholder="Or type a title / author to check your shelf…" value={q} maxLength={160} onChange={e=>setQ(e.target.value)}/>
      <button type="submit" className="secondary" disabled={!q.trim()}>Check</button>
    </form>
    <div className="hero-stats" aria-label="Shelf summary">
      <span><b>{owned}</b> owned</span><span aria-hidden="true">·</span>
      <span><b>{wish.length}</b> wishlist{wish[0]&&<> · top: <button className="quiet inline" onClick={()=>check(wish[0].title)}>{wish[0].title}</button></>}</span><span aria-hidden="true">·</span>
      <span><b>{lent}</b> lent out</span>
      <button className="quiet inline hero-browse" onClick={browse}>Browse catalog</button>
    </div>
  </section>
}
export function Desk({library,now,prefs,selected,open,scan,browse,log,shelf,quickLog,acquire,updatePage,choose,onCheck}: DeskProps & {onCheck?:(q:string)=>void}) {
  const queue = readingQueue(library);
  const active = queue.find(book => book.isbn === selected) ?? queue[0];
  const wish = library.books.filter(book => !book.owned && book.want).sort(byPriority)[0];
  const finished = library.books.find(book => book.status === "Finished");
  const featured = active ?? wish ?? finished ?? library.books[0];
  const [saving,setSaving]=useState(false), [error,setError]=useState("");
  const logged = !!active && library.activity[dateKey(now)]?.includes(active.isbn);
  async function action(commit: () => Promise<void>) {
    if (saving) return;
    setSaving(true);setError("");
    try {await commit();} catch(e) {setError(message(e));} finally {setSaving(false);}
  }
  const context = active ? active.status === "Reading" ? "Currently reading" : "Up next"
    : wish ? "First on your wishlist" : finished ? "Finished reading" : featured ? "Saved for later" : "Build your shelf";
  return <>
    <HomeHero library={library} scan={scan} browse={browse} check={q=>onCheck?q&&onCheck(q):undefined}/>
    <div className="desk-grid slim">
      <section className={"current-card panel slim " + (featured ? "has-book" : "first-book")}>
        <div className="current-figure">{featured
          ? <button className="spot-cover open-cover" aria-label="Book details" onClick={() => open(featured)}><Cover book={featured}/></button>
          : <ScanGlyph/>}</div>
        <div className="current-info">
          <div className="current-context"><span className="section-label"><span className="signal-dot"/>{context}</span>
            {queue.length > 1 && <button className="switch-reading" aria-label="Switch book" title="Switch book" onClick={choose}>Switch</button>}
          </div>
          <h2>{featured ? <button className="title-button" onClick={()=>open(featured)}>{featured.title}</button> : "Add your first book."}</h2>
          <p>{featured?.author ?? "Point your camera at the ISBN on the back cover."}</p>
          {!active && wish?.reason && <blockquote className="wish-reason">{wish.reason}</blockquote>}
          {!!active?.currentPage && <div className="desk-bookmark"><span>Page {active.currentPage}{active.totalPages ? " of "+active.totalPages : ""}</span>
            {!!active.totalPages && <progress aria-label="Reading progress" max={active.totalPages} value={active.currentPage}/>}</div>}
          {error && <p className="notice error" role="alert">{error}</p>}
          <div className="book-actions">
            {active ? <>
              <button className="primary" onClick={()=>updatePage(active)}><Bookmark/>Update page</button>
              <button className="text-button" disabled={saving} onClick={()=>logged ? log(dateKey(now),active.isbn) : void action(()=>quickLog(active.isbn))}><Check/>{logged ? "Logged today" : "Log reading"}</button>
            </> : wish ? <>
              <button className="primary" disabled={saving} onClick={()=>void action(()=>acquire(wish))}><BookCheck/>Mark as owned</button>
              <button className="text-button" onClick={()=>shelf("Wishlist")}>Wishlist </button>
            </> : finished ? <>
              <button className="primary" onClick={()=>open(finished,true)}><NotebookPen/>Open notes</button>
              <button className="text-button" onClick={browse}>Find a book </button>
            </> : <>
              <button className="primary" onClick={scan}><ScanLine/>{featured ? "Scan another book" : "Scan a book"}</button>
              <button className="text-button" onClick={browse}>Browse catalog </button>
            </>}
          </div>
        </div>
      </section>
      <WeekCard library={library} now={now} prefs={prefs} log={log}/>
    </div>
    <section className="shelves"><div className="section-head"><h2>Your shelves</h2><button className="quiet" onClick={()=>shelf("All books")}>View library </button></div>
      <div className="shelf-stacks">{(["Owned","Wishlist","Finished"] as const).map((name,i)=>{
        const books=library.books.filter(book=>name==="Owned" ? book.owned : name==="Wishlist" ? !book.owned&&book.want : book.status==="Finished");
        return <button key={name} className={"shelf-stack shelf-"+i} onClick={()=>shelf(name)}>
          <div className="stack-art" aria-hidden="true">{[0,1,2,3,4].map(n=><i key={n} style={{"--i":n,backgroundImage:books[n]?.cover?'url("'+books[n].cover+'")':undefined} as CSSProperties}/>)}</div>
          <div><b>{name}</b><small>{books.length} {books.length===1?"book":"books"}</small></div>
        </button>;})}</div>
    </section></>;
}
export function Activity({library,now,log}:{library:Library;now:Date;log:(d:string)=>void}){
 const [month,M]=useState(0)
 const pivot=new Date(now.getFullYear(),now.getMonth()+month,1,12), start=dayOffset(pivot,-((pivot.getDay()+6)%7)),today=dateKey(now)
 const cells=Array.from({length:42},(_,i)=>dayOffset(start,i)),history=Object.keys(library.activity).filter(d=>library.activity[d]?.length).sort().reverse()
 return <><div className="stats">{[[streak(library.activity,today),'Current streak'],[streak(library.activity,today,true),'Longest streak'],[history.length,'Reading days']].map(([v,k])=><div className="panel" key={k}><span>{k}</span><b>{v}</b></div>)}</div><div className="activity-layout"><section className="panel calendar"><header><h2>{pivot.toLocaleDateString('en',{month:'long',year:'numeric'})}</h2><div className="week-nav"><button className="round small" aria-label="Previous month" onClick={()=>M(month-1)}>Prev</button><button className="round small" aria-label="Next month" disabled={!month} onClick={()=>M(month+1)}>Next</button></div></header>
 <div className="month-grid" key={month}>{['M','T','W','T','F','S','S'].map((s,i)=><small key={i}>{s}</small>)}{cells.map((d,i)=>{const day=dateKey(d);return <button className={(library.activity[day]?.length?'filled ':'')+(day===today?'today':'')} key={day} style={{'--order':i} as CSSProperties} disabled={d.getMonth()!==pivot.getMonth()||day>today} aria-label={day} onClick={()=>log(day)}>{d.getMonth()===pivot.getMonth()?d.getDate():''}</button>})}</div></section>
 <section className="panel reading-history"><h2>Reading log</h2>{history.length?history.slice(0,15).map(d=><button key={d} onClick={()=>log(d)}><span className="history-dot"/><span><b>{dayText(d,{month:'short',day:'numeric',year:'numeric'})}</b><small>{library.activity[d].map(id=>library.books.find(b=>b.isbn===id)?.title).filter(Boolean).join(' · ')}</small></span></button>):<p>Days you log will appear here. Select a date to record a book.</p>}</section></div></>
}


