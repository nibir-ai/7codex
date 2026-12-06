import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {Globe2, Keyboard, LoaderCircle, ScanLine, Search} from "lucide-react";
import { cacheBook } from './storage';
import { catalog, searchEditions } from "./catalog";
import { matchesBook, searchTerms, shelfLabel, titleRelevance, words } from "./shelf";
import { Cover } from "./UI";
import type { Book, Entry } from "./types";

function BookResults({heading, books, pick, label, sizes}: {
  heading?: string; books: Book[]; pick: (book: Book) => void; label: (book: Book) => string; sizes?: Record<string,number>;
}) {
  const [increment, setLimit] = useState(16);
  const limit=(heading&&sizes)?(sizes[heading]??16):increment;
  if (!books.length) return null;
  return <section className="finder-group">
    {heading && <h3>{heading}</h3>}
    <div className="search-results">{books.slice(0,limit).map(book =>
      <button data-result-isbn={book.isbn} key={book.isbn} onClick={() => pick(book)}>
        <span className="thumb"><Cover book={book}/></span>
        <span className="result-copy"><b>{book.title}</b><small>{book.author}</small><small className="edition-line">{label(book)}</small></span>
        </button>
    )}</div>
    {books.length > limit && <button className="quiet" onClick={() => {if(heading&&sizes)sizes[heading]=limit+24;setLimit(limit+24);}}>Show more books</button>}
  </section>;
}

export function BookPicker({heading, books, pick,autoFocus=false}: {heading: string; books: Entry[]; pick: (book: Entry) => void; autoFocus?:boolean}) {
  const [query, setQuery] = useState("");
  const terms = searchTerms(query);
  const matches = books.filter(book => matchesBook(book, terms));
  if(query.trim())matches.sort((a,b)=>titleRelevance(b,query)-titleRelevance(a,query));
  return <><h2 id="dialog-title">{heading}</h2><label className="shelf-search"><Search/>
    <input type="search" autoFocus={autoFocus} aria-label="Filter books" placeholder="Title, author or ISBN" value={query} maxLength={160} onChange={e => setQuery(e.target.value)}/>
  </label><BookResults books={matches} pick={book => pick(book as Entry)} label={book => shelfLabel(book as Entry)}/>
    {!matches.length && <p className="notice">No books match this search.</p>}</>;
}

export function FindBooks({books, query, setQuery, cache, pick, scan, view}: {
  books: Entry[]; query: string; setQuery: (query: string) => void; cache: Map<string,Book[]>;
  pick: (book: Book) => void; scan: (initialIsbn?: string) => void; view: {top: number;focus: string;sizes:Record<string,number>};
}) {
  const [busy, setBusy] = useState(false), [error,setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  const body = useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const dialog=body.current?.closest('dialog');if(!dialog)return;
    const restore=()=>{if(view.focus)dialog.querySelector<HTMLElement>('[data-result-isbn="'+view.focus+'"]')?.focus({preventScroll:true});dialog.scrollTop=view.top;};
    const raf=requestAnimationFrame(restore);
    return ()=>cancelAnimationFrame(raf);
  },[view]);
  function openResult(book:Book){
    view.top=body.current?.closest('dialog')?.scrollTop??0;view.focus=book.isbn;pick(book);
  }
  useEffect(() => () => controller.current?.abort(), []);
  const terms = searchTerms(query), key = words(query), catalogQuery = query.trim() || 'subject:fiction';
  const cacheKey = key || 'browse:fiction', online = cache.get(cacheKey);
  const code = terms.length === 1 && /^97[89]\d{10}$/.test(terms[0]) ? terms[0] : "";
  const saved = books.filter(book => matchesBook(book, terms, book.reason));
  if(key)saved.sort((a,b)=>titleRelevance(b,query)-titleRelevance(a,query));
  const present = new Set(books.map(book => book.isbn));
  const bundled = terms.length ? catalog.filter(book => !present.has(book.isbn) && matchesBook(book, terms)) : [];
  const local = new Set(saved.map(book => book.isbn));
  const available = new Set(bundled.map(book => book.isbn));
  const remote = online?.filter(book => !local.has(book.isbn) && !available.has(book.isbn)) ?? [];
  function edit(value: string) {
    controller.current?.abort();controller.current=null;view.sizes={};view.focus='';view.top=0;setBusy(false);setError('');setQuery(value);
  }
  const runSearch=useRef<()=>void>(()=>{});
  useEffect(()=>{
    if(code||online||(key.length>0&&key.length<3))return;
    const timer=setTimeout(()=>runSearch.current(),key?620:100);
    return ()=>clearTimeout(timer);
  },[cacheKey,code,online]);
  async function submit() {
    if (code) {
      const found = [...saved,...bundled].find(book => book.isbn === code);
      if (found) openResult(found); else {view.top=body.current?.closest('dialog')?.scrollTop??0;scan(code);}
      return;
    }
    if ((key.length>0&&key.length<2)||busy||online||controller.current) return;
    if (!navigator.onLine) {setError("You’re offline. Your shelf and the built-in catalog are available.");return;}
    setBusy(true); setError("");
    const request = new AbortController(); controller.current = request;
    try {
      const found = await searchEditions(catalogQuery,request.signal);
      if (!request.signal.aborted) {
        if (cache.size >= 24) cache.delete(cache.keys().next().value!);
        cache.set(cacheKey,found);
      }
    } catch (err) {
      if(!request.signal.aborted)setError(err instanceof Error && /quota|incomplete|couldn’t/.test(err.message)?err.message:"The online catalog couldn’t be reached. Try again or enter an ISBN.");
    } finally {if(controller.current===request){controller.current=null;if(!request.signal.aborted)setBusy(false);}}
  }
  runSearch.current=()=>{if(!code)void submit();};
  return <div ref={body}><div className="dialog-icon"><Search/></div><h2 id="dialog-title">Find a book</h2>
    <form onSubmit={e => {e.preventDefault();void submit();}}>
      <label>Title, author or ISBN<input type="search" autoFocus={!view.focus} value={query} maxLength={160} placeholder="Search your library and catalog" onChange={e => edit(e.target.value)}/></label>
      {code && <button className="secondary full"><Keyboard/>Open this ISBN</button>}
    </form>
    <BookResults heading="On your shelf" sizes={view.sizes} books={saved} pick={openResult} label={book => shelfLabel(book as Entry)}/>
    <BookResults heading="Available offline" sizes={view.sizes} books={bundled} pick={openResult} label={book => "ISBN " + book.isbn}/>
    {busy&&<p className="finder-hint" role="status"><LoaderCircle size={14} className="spin"/> Searching catalog…</p>}
    {error && <><p className="notice" role="alert">{error}</p><button className="secondary full" onClick={()=>void submit()}><Globe2/>Retry catalog search</button></>}
    <BookResults heading={key?"Catalog results":"Explore fiction"} sizes={view.sizes} books={remote} pick={book=>{void cacheBook(book).catch(()=>{});openResult(book);}} label={book => (book.source?book.source+" · ":"")+"ISBN "+book.isbn}/>
    {online && !remote.length && !bundled.length && <p className="notice" role="status">{local.size ? "No additional editions found." : "No editions with an ISBN found. Try a different title or author."}</p>}
    {key.length===1 && !local.size && !bundled.length && !busy && !error && <p className="finder-hint">No matches on this device.</p>}
    <button className="quiet full" onClick={() => {view.top=body.current?.closest("dialog")?.scrollTop??0;scan();}}><ScanLine/>Look up an ISBN</button>
  </div>;
}
