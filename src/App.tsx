import {useCallback,useEffect,useMemo,useRef,useState,type CSSProperties} from 'react'
import {AnimatePresence,motion,MotionConfig} from 'motion/react'
import {App as NativeApp} from '@capacitor/app'
import {Capacitor} from '@capacitor/core'
import {BookOpen, Bookmark, CalendarDays, Check, Flame, Grid2X2, LayoutDashboard, LibraryBig, NotebookPen, Plus, ScanLine, Search, UserRound, X} from 'lucide-react';
import {Brand,Mark,colors} from './Identity'
import {BootLoader} from './Boot'
import {Onboarding,spring} from './Onboarding'
import {lazy,Suspense} from 'react'
const AccountPage=lazy(()=>import('./AccountPage').then(m=>({default:m.AccountPage})))
import {Activity,Desk} from './Reading'
import {LogBook} from './LogBook'
import {ShelfOrder} from './ShelfOrder'
import {useSheets} from './useSheets'
import {readingTaste,tasteMatch} from './recommendations'
import {useReadingWidgets} from './widgets'
const Discover=lazy(()=>import('./Discover').then(m=>({default:m.Discover})))
const BookFormLazy=lazy(()=>import('./Forms').then(m=>({default:m.BookForm})))
const BookmarkEditor=lazy(()=>import('./Forms').then(m=>({default:m.BookmarkEditor})))
import type {NoteDraft} from './Forms'
const FindBooks=lazy(()=>import('./FindBooks').then(m=>({default:m.FindBooks})))
const BookPicker=lazy(()=>import('./FindBooks').then(m=>({default:m.BookPicker})))
import {byPriority,matchesBook,noteSearch,readingQueue,searchTerms} from './shelf'
const Scanner=lazy(()=>import('./Scanner').then(m=>({default:m.Scanner})))
import {BookCard,Cover,Dialog,Empty} from './UI'
import {draftPrefs,onboardingDone,onlineAccount,useReader} from './reader'
import {dateKey,defaults,haptic,message,type Book,type Entry,type Library,type Note,type Preferences} from './types'
import {pendingIsbns,dequeueIsbn} from './scanQueue'
import {lookup} from './catalog'
import {DecisionSheet} from './DecisionSheet'

const routes=[{id:'room',label:'Reading desk',short:'Desk',Icon:LayoutDashboard},{id:'library',label:'Library',short:'Library',Icon:LibraryBig},{id:'activity',label:'Activity',short:'Activity',Icon:Flame},{id:'notebook',label:'Notebook',short:'Notes',Icon:NotebookPen},{id:'account',label:'Account',short:'Account',Icon:UserRound}] as const
/** Activity is secondary: reachable via the Home week strip + #activity deep links, not a peer tab. */
const primaryRoutes=routes.filter(r=>r.id!=='activity')
type Page=typeof routes[number]['id']
type Modal = {kind:'book';book:Book;notes?:boolean;noteId?:string;fromSearch?:boolean;scanned?:boolean;original?:Entry}
 | {kind:'log';day:string;isbn?:string;choosing?:boolean} | {kind:'scan';initialIsbn?:string;fromSearch?:boolean} | {kind:'search'}
 | {kind:'discover'} | {kind:'bookmark';book:Entry} | {kind:'pick';purpose:'desk'|'note'}
const deletionRequested=()=>new URLSearchParams(location.search).get('manage')==='delete'||sessionStorage.getItem('7codex.deleteIntent')==='yes';
const route=():Page=>deletionRequested()?'account':routes.find(r=>r.id===location.hash.slice(1))?.id||(location.hash==='#wishlist'?'library':'room')
const filters=['All books','Owned','Unread','Reading','Finished','Wishlist','Unowned']
export function App(){
 const reader=useReader(),a=reader.account,[page,P]=useState<Page>(route),[filter,F]=useState(location.hash==='#wishlist'?'Wishlist':'All books'),[sort,Sort]=useState('default'),[search,Q]=useState(''),[now,N]=useState(()=>new Date()),[toast,T]=useState(''),[tour,Replay]=useState(false),[setup,U]=useState(draftPrefs)
 const lastFocus=useRef<HTMLElement|null>(null);
 const sheets=useSheets<Modal>(()=>requestAnimationFrame(()=>lastFocus.current?.isConnected&&lastFocus.current.focus({preventScroll:true})));
 const modal=sheets.current;
 const searchView=useRef({top:0,focus:'',sizes:{} as Record<string,number>});
 const [deleteIntent,setDeleteIntent]=useState(()=>{if(deletionRequested()){sessionStorage.setItem('7codex.deleteIntent','yes');return true}return false});
 const [shelfQuery,setShelfQuery]=useState(''),[noteQuery,setNoteQuery]=useState('');
 const identity=a ? (onlineAccount(a)?a.cloudId:'device:'+a.email) : '';
 const taste=useMemo(()=>a?readingTaste(a.library):[],[a?.library.books,a?.library.activity]);
 const drafts=useMemo(()=>new Map<string,NoteDraft>(),[identity]);
 const searchCache=useMemo(()=>new Map<string,Book[]>(),[identity]);
 const [deskChoice,chooseDesk]=useState({reader:'',isbn:''});
 const [acquiring,setAcquiring]=useState('');
 useEffect(()=>{
   setShelfQuery('');setNoteQuery('');Q('');Sort('default');F(location.hash==='#wishlist'?'Wishlist':'All books');
   chooseDesk({reader:'',isbn:''});sheets.dismiss()
 },[identity])
 const introBack=useRef<()=>boolean>(()=>false),saving=useRef(false)
 const undoStack=useRef<Library[]>([])
 const [undoable,setUndoable]=useState(false)
 function snapshot(){if(a){undoStack.current.push(a.library);if(undoStack.current.length>5)undoStack.current.shift();setUndoable(true)}}
 async function undo(){const prev=undoStack.current.pop();if(!prev)return;setUndoable(!!undoStack.current.length);await reader.change(prev);notify('Undone');haptic()}
 const prefs=tour||!a?setup:a.library.preferences||defaults
 const notify=useCallback((s:string)=>T(s),[])
 useEffect(()=>{const root=document.documentElement;root.style.setProperty('--accent',colors[prefs.accent]||colors.iris);root.dataset.motion=prefs.motion?'on':'off';root.dataset.haptics=prefs.haptics?'on':'off'},[prefs.accent,prefs.motion,prefs.haptics])
 useEffect(()=>{if(!toast)return;const t=setTimeout(()=>T(''),3600);return()=>clearTimeout(t)},[toast])
 useEffect(()=>{const n=()=>N(new Date()),timer=setInterval(n,30000);window.addEventListener('focus',n);return()=>{clearInterval(timer);window.removeEventListener('focus',n)}},[])
 useEffect(()=>{const fn=()=>{if(location.hash==='#wishlist')F('Wishlist');P(route())};window.addEventListener('hashchange',fn);return()=>window.removeEventListener('hashchange',fn)},[])
 useEffect(()=>{document.title='7codex · '+(a?routes.find(r=>r.id===page)!.label:'Reader setup')},[page,a?.email])
 function go(p:Page){if(saving.current)return;P(p);if(location.hash!=='#'+p)location.hash=p;window.scrollTo(0,0)}
 function open(m:Modal){
   if(saving.current)return;
   if(!modal)lastFocus.current=document.activeElement as HTMLElement;
   if(m.kind==='search'){Q('');searchView.current={top:0,focus:'',sizes:{}}}
   if(modal?.kind==='scan'&&m.kind==='book')sheets.replace(m);else sheets.push(m)
 }
 function close(){if(!saving.current)sheets.back()}
 function book(b:Book,notes=false,noteId?:string,fromSearch=false,scanned=false){
   const original=a?.library.books.find(entry=>entry.isbn===b.isbn);
   open({kind:'book',book:original??b,notes,noteId,fromSearch,scanned,original})
 }
 useReadingWidgets(reader.ready,a?.library,deskChoice.reader===identity?deskChoice.isbn:'',({action,isbn})=>{
   const target=a?.library.books.find(entry=>entry.isbn===isbn);
   if(action==='log')open({kind:'log',day:dateKey(),isbn:target?.isbn});
   else if(action==='bookmark'&&target)open({kind:'bookmark',book:target});
   else if(action==='book'&&target)book(target);
   else if(action==='scan')open({kind:'scan'});
   else if(action==='activity'||action==='desk'||!target){if(modal)sheets.dismiss();go(action==='activity'?'activity':'room')}
 });
 function showShelf(f:string){F(f);setShelfQuery('');go('library')}
 function updateSetup(v:Preferences){U(v);localStorage.setItem('7codex.setup',JSON.stringify(v));localStorage.setItem('7codex.applySetup','yes')}
 async function finishReplay(){if(a)try{await reader.change({...a.library,preferences:setup});Replay(false);notify('Preferences saved')}catch(e){notify(message(e))}}
 useEffect(()=>{function key(e:KeyboardEvent){if(a&&!tour&&!document.querySelector('dialog[open]')&&(e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();open({kind:'search'})}if(a&&(e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){e.preventDefault();void undo()}}window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[a?.email,tour])
 const nativeBack=useRef<()=>void>(()=>{});
 nativeBack.current=()=>{if(modal)close();else if(document.querySelector('dialog[open]'))(document.querySelector('dialog[open] .close') as HTMLButtonElement)?.click();else if((!a||tour)&&introBack.current())return;else if(a&&page!=='room')go('room');else void NativeApp.minimizeApp()};
 useEffect(()=>{if(!Capacitor.isNativePlatform())return;const listener=NativeApp.addListener('backButton',()=>nativeBack.current());return()=>{void listener.then(x=>x.remove())}},[])
 async function saveEntry(entry:Entry, feedback='Saved to your shelf', original?:Entry){
   if(!a||saving.current)return;saving.current=true
   try{
     const old=a.library.books.find(b=>b.isbn===entry.isbn), day=dateKey();
     if(original && (!old || (['owned','status','want','priority','currentPage','totalPages','reason','lastReadAt','summary'] as const).some(key=>old[key]!==original[key])))throw Error('This book changed. Reopen it to see the latest version.');
     const advanced=(entry.currentPage??0)>(old?.currentPage??0);
     const activity=advanced?{...a.library.activity,[day]:Array.from(new Set([...(a.library.activity[day]||[]),entry.isbn]))}:a.library.activity;
     await reader.change({...a.library,activity,books:[{...old,...entry,...(advanced?{lastReadAt:Date.now()}:{})},...a.library.books.filter(b=>b.isbn!==entry.isbn)]});sheets.dismiss();haptic();notify(feedback)}finally{saving.current=false}
 }
 async function acquire(b:Entry){
   await saveEntry({...b,owned:true,want:false,priority:0},'Moved to your owned shelf',b)
 }
 function addFromWishlist(b:Entry){
   if(acquiring||saving.current)return;
   setAcquiring(b.isbn);void acquire(b).catch(e=>notify(message(e))).finally(()=>setAcquiring(''));
 }
 function checkNote(original:Note){
   const current=a?.library.notes.find(n=>n.id===original.id);
   if(!current || current.text!==original.text || current.photo!==original.photo || current.page!==original.page || current.edited!==original.edited)throw Error('This note changed. Reopen it to see the latest version.');
 }
 async function saveNote(n:Note,original?:Note){
   if(!a)return;if(original)checkNote(original);
   const notes=original?a.library.notes.map(row=>row.id===n.id?n:row):[n,...a.library.notes];
   await reader.change({...a.library,notes});notify(original?'Note updated':'Note saved');haptic();
 }
 async function removeNote(n:Note){if(!a)return;checkNote(n);snapshot();await reader.change({...a.library,notes:a.library.notes.filter(row=>row.id!==n.id)});notify('Note deleted')}
 async function removeEntry(b:Book){if(!a)return;snapshot();const l=a.library;const activity:Library['activity']={};for(const [day,ids] of Object.entries(l.activity)){const kept=ids.filter(id=>id!==b.isbn);if(kept.length)activity[day]=kept}await reader.change({...l,activity,books:l.books.filter(e=>e.isbn!==b.isbn),notes:l.notes.filter(n=>n.isbn!==b.isbn)});drafts.delete(b.isbn);sheets.dismiss();notify('Book removed')}
 async function log(day:string,isbn:string,remove:boolean){
   if(!a)return;const {library:l}=a,activity={...l.activity},ids=new Set(activity[day]||[])
   if(remove)ids.delete(isbn);else ids.add(isbn)
   if(ids.size)activity[day]=[...ids];else delete activity[day]
   await reader.change({...l,activity,books:l.books.map(b=>!remove&&b.isbn===isbn?{...b,status:b.status==='Unread'?'Reading':b.status,...(day===dateKey()?{lastReadAt:Date.now()}:{})}:b)})
   sheets.dismiss();if(!remove)haptic();notify(remove?'Reading log removed':'Reading day logged')
 }
 function nav(p:Page){go(p)}
useEffect(()=>{if(!a||!navigator.onLine)return;let alive=true;const drain=async()=>{for(const code of pendingIsbns()){if(!alive)return;try{const b=await lookup(code,new AbortController().signal);if(b){dequeueIsbn(code);notify('Found “'+b.title+'” — open it from search.')}}catch{/* still offline */}}};const t=setTimeout(()=>void drain(),2500);const onOnline=()=>void drain();window.addEventListener('online',onOnline);return()=>{alive=false;clearTimeout(t);window.removeEventListener('online',onOnline)}},[a?.email])
 const wrap=(content:React.ReactNode)=><MotionConfig reducedMotion={prefs.motion?'user':'always'}>{content}{reader.failure&&<div className="global-error" role="alert">{reader.failure}<button aria-label="Dismiss error" onClick={reader.clearFailure}><X/></button></div>}{toast&&<div key={toast} role="status" className="toast"><span><Check size={14}/></span>{toast}{undoable&&<button className="quiet" onClick={()=>void undo()}>Undo</button>}<button aria-label="Dismiss message" onClick={()=>T('')}><X size={14}/></button></div>}</MotionConfig>
 if(!reader.ready)return <BootLoader/>
 if(!a||tour||reader.recovery)return wrap(<Onboarding returning={!tour&&(onboardingDone()||deleteIntent)} recovery={reader.recovery} replay={tour} prefs={prefs} update={updateSetup} deviceDone={reader.deviceDone} saveTaste={reader.saveTasteDraft} finishReplay={()=>void finishReplay()} onBackRef={f=>{introBack.current=f}}/>)
 const l=a.library,{books,notes}=l
 const records=books.filter(b=>filter==='All books'||(filter==='Owned'?b.owned:filter==='Unowned'?!b.owned:filter==='Wishlist'?!b.owned&&b.want:(filter==='Unread'?b.owned&&b.status==='Unread':b.status===filter))).sort((x,y)=>sort==='title'?x.title.localeCompare(y.title):sort==='author'?x.author.localeCompare(y.author)||x.title.localeCompare(y.title):filter==='Wishlist'&&sort==='default'?byPriority(x,y):y.added-x.added)
 const bookIndex=new Map(books.map(b=>[b.isbn,b]));
 const shelfTerm=shelfQuery.trim(),noteTerm=noteQuery.trim(),shelfTerms=searchTerms(shelfTerm),noteFilter=noteSearch(noteTerm);
 const matches=records.filter(b=>matchesBook(b,shelfTerms,b.reason));
 const noteMatches=notes.filter(n=>{const b=bookIndex.get(n.isbn);return b&&(noteFilter.page===undefined||n.page===noteFilter.page)&&matchesBook(b,noteFilter.terms,n.text+(n.page?' page '+n.page:''))});
 function newNote(){if(books.length===1)book(books[0],true);else open({kind:'pick',purpose:'note'})}
 const active=routes.find(r=>r.id===page)!
 return wrap(<div className="app-shell"><aside className="rail"><button className="brand-home" aria-label="7codex home" onClick={()=>go('room')}><Brand/></button><nav aria-label="Workspace">{primaryRoutes.filter(r=>r.id!=='account').map(r=><button key={r.id} aria-current={page===r.id?'page':undefined} onClick={()=>nav(r.id)}>{page===r.id&&<motion.span className="rail-cursor" layoutId="rail-cursor" transition={spring}/>}<r.Icon/><span>{r.label}</span>{r.id==='library'&&<small>{books.length}</small>}</button>)}</nav><div className="rail-end"><button className="rail-account" onClick={()=>go('account')} aria-label="Open account" aria-current={page==='account'?'page':undefined}><span className="avatar">{a.name.slice(0,1).toUpperCase()}</span><span><b>{a.name}</b><small>Account</small></span></button></div></aside>
 <main className="workspace"><header className="topbar"><button className="phone-brand" aria-label="7codex home" onClick={()=>go('room')}><Brand/></button><span className="date-line"><CalendarDays/>{now.toLocaleDateString('en',{weekday:'long',month:'long',day:'numeric'})}</span><div className="top-actions"><button className="search-trigger" aria-label="Search books" onClick={()=>open({kind:'search'})}><Search/><span>Find a book</span><kbd>⌘ / Ctrl K</kbd></button><button className="primary scan-button" onClick={()=>open({kind:'scan'})}><ScanLine/>Scan ISBN</button></div></header>
 <div className="workspace-body"><AnimatePresence mode="wait" initial={false}><motion.div key={page} className="page" initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-6}} transition={{duration:prefs.motion ? .18 : 0}}>
 <header className="page-title"><h1>{active.label}<span>.</span></h1>{page==='room'&&<span className="week-number">{now.toLocaleDateString('en',{month:'short',year:'numeric'})}</span>}{page==='library'&&<button className="quiet for-you-link" onClick={()=>open({kind:'discover'})}>For you</button>}{page==='notebook'&&books.length>0&&<button className="secondary" onClick={newNote}><Plus/>New note</button>}{page==='activity'&&<button className="secondary" onClick={()=>open({kind:'log',day:dateKey()})}><Plus/>Log reading</button>}</header>
 {page==='room'&&<Desk library={l} now={now} prefs={prefs} open={book} scan={()=>open({kind:'scan'})} browse={()=>open({kind:'search'})} log={(day,isbn)=>open({kind:'log',day,isbn})} shelf={showShelf} quickLog={id=>log(dateKey(),id,false)} selected={deskChoice.reader===identity?deskChoice.isbn:''} choose={()=>open({kind:'pick',purpose:'desk'})} updatePage={b=>open({kind:'bookmark',book:b})} acquire={acquire} onCheck={q=>{Q(q);open({kind:'search'})}}/>}
 {page==='library'&&<>{books.length>0&&<label className="shelf-search"><Search/><input type="search" aria-label="Search your library" placeholder="Search title, author or ISBN" value={shelfQuery} onChange={e=>setShelfQuery(e.target.value)}/></label>}<div className="toolbar"><div className="filters" role="group" aria-label="Filter library">{filters.map(f=><button key={f} aria-pressed={f===filter} onClick={()=>F(f)}>{f===filter&&<motion.i layoutId="shelf-filter" transition={spring}/>}<span>{f}</span></button>)}</div><ShelfOrder value={sort} wishlist={filter==='Wishlist'} change={Sort}/></div>{matches.length?<div className="book-grid">{matches.map(b=><div className="shelf-edition" key={b.isbn}><BookCard book={b} entry={b} open={()=>book(b)}/>{filter==='Wishlist'&&<button className="acquire-book" disabled={!!acquiring} aria-label={'Mark '+b.title+' as owned'} onClick={()=>addFromWishlist(b)}><Check size={14}/>{acquiring===b.isbn?'Moving…':'Mark as owned'}</button>}</div>)}</div>:<Empty icon={<LibraryBig/>} heading={shelfTerm?'No matching books':books.length?'This shelf is empty':'Add a book to your shelf'}>{shelfTerm?<button className="quiet" onClick={()=>setShelfQuery('')}>Clear search</button>:books.length?'Choose another filter or add a book.':'Scan its ISBN or find it in the catalog.'}<span className="empty-actions"><button className="secondary" onClick={()=>open({kind:'search'})}><Search/>Find a book</button></span></Empty>}</>}
 {page==='activity'&&<Activity library={l} now={now} log={day=>open({kind:'log',day})}/>}
 {page==='notebook'&&notes.length>0&&<label className="shelf-search"><Search/><input type="search" aria-label="Search notebook" placeholder="Search notes, titles or authors" value={noteQuery} onChange={e=>setNoteQuery(e.target.value)}/></label>}
 {page==='notebook'&&(noteMatches.length?<div className="notes-grid">{noteMatches.map(n=>{const b=bookIndex.get(n.isbn);return b&&<button className="notebook-note panel" key={n.id} onClick={()=>book(b,true,n.id)}><small><BookOpen/>{b.title}</small>{n.photo&&<img src={n.photo} alt="Saved book page"/>}{n.text&&<p>{n.text}</p>}{n.page&&<span className="note-page">Page {n.page}</span>}<time>{new Date(n.created).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'})}</time></button>})}</div>:<Empty icon={<NotebookPen/>} heading={noteTerm?"No matching notes":"Your reading notes"}>{noteTerm?<button className="quiet" onClick={()=>setNoteQuery('')}>Clear search</button>:books.length?"Use New note to write a thought or capture a page.":"Save a book to start its notebook."}<span className="empty-actions"><button className="secondary" onClick={()=>showShelf('All books')}>Open library </button></span></Empty>)}
 {page==='account'&&<Suspense fallback={<div className="boot"><Brand/></div>}><AccountPage requestDelete={deleteIntent} consumeDelete={()=>{sessionStorage.removeItem('7codex.deleteIntent');setDeleteIntent(false);if(location.search.includes('manage=delete'))history.replaceState(null,'','/#account')}} account={a} change={reader.change} refresh={reader.refresh} syncing={reader.syncing} syncError={reader.syncError} logout={async()=>{await reader.logout();P('room');history.replaceState(null,'','/')}} updatedLocal={reader.setAccount} tour={()=>{U(prefs);Replay(true)}} tell={notify}/></Suspense>}
 </motion.div></AnimatePresence></div></main>
 <nav className="dock" aria-label="Mobile navigation">{primaryRoutes.slice(0,2).map(r=><button key={r.id} aria-label={r.label} aria-current={page===r.id?'page':undefined} onClick={()=>nav(r.id)}>{page===r.id&&<motion.i className="dock-pill" layoutId="dock-pill" transition={spring}/>}<r.Icon/><span className={page===r.id?'current':''}>{r.short}</span></button>)}<button className="scan-fab" aria-label="Scan a book" onClick={()=>open({kind:'scan'})}><ScanLine size={26}/></button>{primaryRoutes.slice(2).map(r=><button key={r.id} aria-label={r.label} aria-current={page===r.id?'page':undefined} onClick={()=>nav(r.id)}>{page===r.id&&<motion.i className="dock-pill" layoutId="dock-pill" transition={spring}/>}<r.Icon/><span className={page===r.id?'current':''}>{r.short}</span></button>)}</nav>
 {modal&&<Dialog close={close} key={modal.kind} wide={modal.kind==='book'} variant={modal.kind==='log'?'log-dialog':modal.kind==='search'?'find-dialog':undefined}>
 {modal.kind==='scan'&&<Suspense fallback={<div className="boot"><Brand/></div>}><Scanner books={books} initialIsbn={modal.initialIsbn} onBook={b=>book(b,false,undefined,modal.fromSearch,true)} onClose={close}/></Suspense>}
 {modal.kind==='book'&&modal.fromSearch&&<button className="back-results" onClick={close}>Search results</button>}
 {modal.kind==='discover'&&<Suspense fallback={<div className="boot"><Brand/></div>}><Discover library={l} cache={searchCache} open={b=>book(b)}/></Suspense>}
 {modal.kind==='book'&&<><DecisionSheet key={modal.book.isbn+':'+(modal.scanned?'scan':'shelf')} book={modal.book} entry={books.find(b=>b.isbn===modal.book.isbn)} shelf={books} match={tasteMatch(modal.book,taste,l.taste)} quickSave={async entry=>{await saveEntry(entry,entry.owned?'Saved to your shelf':'Added to wishlist',modal.original);sheets.dismiss()}} scanAgain={()=>sheets.replace({kind:'scan',fromSearch:modal.fromSearch})} onClose={close} autoExpand={!!modal.notes}>{intent=><Suspense fallback={<div className="boot"><Brand/></div>}><BookFormLazy key={modal.book.isbn+':form'} match={null} book={modal.book} entry={books.find(b=>b.isbn===modal.book.isbn)} notes={notes.filter(n=>n.isbn===modal.book.isbn)} initialNotes={!!modal.notes} noteId={modal.noteId} drafts={drafts} save={entry=>saveEntry(entry,'Saved to your shelf',modal.original)} addNote={saveNote} removeNote={removeNote} remove={()=>removeEntry(modal.book)} intent={intent}/></Suspense>}</DecisionSheet></>}
 {modal.kind==='log'&&<LogBook day={modal.day} preselected={modal.isbn} library={l} choosing={!!modal.choosing} choose={choosing=>choosing?sheets.push({...modal,choosing:true}):close()} scan={()=>open({kind:'scan'})} commit={(id,remove)=>log(modal.day,id,remove)}/>}
 {modal.kind==='search'&&<Suspense fallback={<div className="boot"><Brand/></div>}><FindBooks books={books} query={search} setQuery={Q} cache={searchCache} view={searchView.current}
   pick={b=>book(b,false,undefined,true)} scan={initialIsbn=>open({kind:'scan',initialIsbn,fromSearch:true})}/></Suspense>}
 {modal.kind==='bookmark'&&<Suspense fallback={<div className="boot"><Brand/></div>}><BookmarkEditor book={modal.book} save={progress=>saveEntry({...modal.book,...progress},
   progress.status==='Finished'?'Book finished':'Bookmark saved',modal.book)}/></Suspense>}
 {modal.kind==='pick'&&<Suspense fallback={<div className="boot"><Brand/></div>}><BookPicker heading={modal.purpose==='desk'?'Switch book':'Choose a book for your note'}
   books={modal.purpose==='desk'?readingQueue(l):[...readingQueue(l),...books.filter(b=>b.status==='Finished'||(!b.owned&&b.status==='Unread'))]}
   pick={b=>{if(modal.purpose==='desk'){chooseDesk({reader:identity,isbn:b.isbn});close()}else book(b,true)}}/></Suspense>}
 </Dialog>}</div>)
}

