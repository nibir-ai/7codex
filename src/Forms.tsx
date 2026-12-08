import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {BookCheck, Bookmark, Camera, Check, ImagePlus, LibraryBig, LockKeyhole, NotebookPen, Pencil, Trash2, Save, Smile, X, Star} from "lucide-react";
import { PageCapture, pageJpeg } from "./PageCapture";
import { Cover, hue } from "./UI";
import { bookmark } from "./shelf";
import { lookup } from "./catalog";
import { tasteColor } from "./recommendations";

import {
  type Book,
  type Entry,
  type Note,
  type Status,
  message,
} from "./types";

type BookProps = {
  book: Book;
  match: {percent:number;count:number;reason:string}|null;
  entry?: Entry;
  notes: Note[];
  initialNotes: boolean;
  noteId?: string;
  drafts: Map<string,NoteDraft>;
  remove: () => Promise<void>;
  save: (entry: Entry) => Promise<void>;
  addNote: (note: Note, original?: Note) => Promise<void>;
  removeNote: (note: Note) => Promise<void>;
  /** Decision-sheet ownership intent ("own" | "want") for fresh scans. */
  intent?: "own" | "want";
};
export type NoteDraft = {text: string; photo: string; page: string};
export function BookForm({
  book,
  entry, match,
  notes,
  initialNotes,
  noteId, drafts,
  save,
  addNote,remove,removeNote,
  intent,
}: BookProps) {
  const [tab, setTab] = useState(initialNotes && entry ? "notes" : "book"),
    [owned, setOwned] = useState(entry?.owned ?? (intent ? intent === "own" : true)),
    [status, setStatus] = useState<Status>(entry?.status ?? "Unread");
  const [want, setWant] = useState(entry?.want ?? (intent ? intent === "want" : true)),
    [priority, setPriority] = useState(entry?.priority || 3),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [confirmRemove,confirm]=useState(false);
  const [page, setPage] = useState(entry?.currentPage?.toString() ?? "");
  const [total, setTotal] = useState((entry?.totalPages ?? book.totalPages)?.toString() ?? "");
  const [reason, setReason] = useState(entry?.reason ?? "");
  const [rating, setRating] = useState<number>(entry?.rating ?? 0);
  const [tagsText, setTagsText] = useState((entry?.tags ?? []).join(", "));
  const [location, setLocation] = useState(entry?.location ?? "");
  const [borrowedFrom, setBorrowedFrom] = useState(entry?.borrowedFrom ?? "");
  const [lentTo, setLentTo] = useState(entry?.lentTo ?? "");
  const [dueBack, setDueBack] = useState(entry?.dueBackAt ? new Date(entry.dueBackAt).toISOString().slice(0, 10) : "");
  const [editTitle, setEditTitle] = useState(book.title);
  const [editAuthor, setEditAuthor] = useState(book.author);
  const [editCover, setEditCover] = useState(book.cover ?? "");
  const [metadata, setMetadata] = useState<Book>(book);
  const [looking, setLooking] = useState(false), [lookupMessage,setLookupMessage] = useState("");
  // Keep ownership in sync with the decision-sheet choice for fresh scans.
  const intentRef = useRef(intent);
  useEffect(() => {
    if (intentRef.current === intent) return;
    intentRef.current = intent;
    if (!entry && intent) { setOwned(intent === "own"); setWant(intent === "want"); }
  }, [intent, entry]);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  async function findSummary() {
    if (looking) return;
    if (!navigator.onLine) {setLookupMessage("Connect to look up this edition’s summary.");return;}
    const controller = new AbortController();request.current=controller;
    setLooking(true);setLookupMessage("");
    try {
      const result = await lookup(book.isbn, controller.signal, true);
      if (controller.signal.aborted) return;
      if (result?.summary) setMetadata({...metadata,summary:result.summary,source:result.source ?? metadata.source});
      else setLookupMessage("The catalogs have no summary for this edition.");
    } catch {if (!controller.signal.aborted) setLookupMessage("The catalog couldn’t be reached. Try again.");}
    finally {if (!controller.signal.aborted) setLooking(false);}
  }
  async function submit() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const cleanedTags = [...new Set(tagsText.split(",").map((t) => t.trim()).filter(Boolean))].slice(0, 20);
      const dueMs = dueBack ? Date.parse(dueBack + "T12:00:00") : undefined;
      await save({
        ...entry, ...metadata,
        title: editTitle.trim() || metadata.title,
        author: editAuthor.trim(),
        cover: editCover.trim() || undefined,
        ...bookmark(page, total, status),
        reason: reason.trim() || undefined,
        owned,
        want: !owned && want,
        priority: !owned && want ? priority : 0,
        added: entry?.added ?? Date.now(),
        rating: rating > 0 ? rating : undefined,
        tags: cleanedTags.length ? cleanedTags : undefined,
        location: location.trim() || undefined,
        borrowedFrom: borrowedFrom.trim() || undefined,
        borrowedAt: borrowedFrom.trim() ? (entry?.borrowedAt ?? Date.now()) : undefined,
        lentTo: lentTo.trim() || undefined,
        lentAt: lentTo.trim() ? (entry?.lentAt ?? Date.now()) : undefined,
        dueBackAt: lentTo.trim() && dueMs && !Number.isNaN(dueMs) ? dueMs : undefined,
      });
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="detail-head">
        <div className={"detail-cover " + hue(book)}>
          <Cover book={book} />
        </div>
        <div>
          <span className="eyebrow">{entry ? entry.owned ? "You own this book" : entry.want ? "On your wishlist" : "Saved · Unowned" : book.genre || "Book details"}</span>
          <h2 id="dialog-title">{book.title}</h2>
          <p>{book.author || "Author unavailable"}</p>
          <small>ISBN {book.isbn}</small>
        </div>
      </div>
      {match && <div className="taste-match"><b style={{color:tasteColor(match.percent)}}>{match.percent}<small>%</small></b><div><strong>Estimated taste match</strong><p>{match.reason}</p><small>Based on {match.count} books in your reading history</small></div></div>}
      {entry && (
        <div className="segmented">
          <button aria-pressed={tab === "book"} onClick={() => setTab("book")}>
            <LibraryBig />
            Book details
          </button>
          <button
            aria-pressed={tab === "notes"}
            onClick={() => setTab("notes")}
          >
            <NotebookPen />
            Notes ({notes.length})
          </button>
        </div>
      )}
      {tab === "book" ? (
        <>
          <p className="summary">
            {metadata.summary || "No summary saved for this edition."}
          </p>
          {!metadata.summary && <button className="quiet" disabled={looking} onClick={() => void findSummary()}>{looking ? "Looking up summary…" : "Find a summary"}</button>}
          {lookupMessage && <p className="notice" role="status">{lookupMessage}</p>}
          {metadata.source && (
            <small className="source">Book details from {metadata.source}</small>
          )}
          <fieldset>
            <legend>Ownership</legend>
            <div className="choice-grid">
              <button aria-pressed={owned} onClick={() => setOwned(true)}>
                <BookCheck />I own it
                {owned && <Check className="choice-check" />}
              </button>
              <button aria-pressed={!owned} onClick={() => setOwned(false)}>
                <Bookmark />I don’t own it
                {!owned && <Check className="choice-check" />}
              </button>
            </div>
          </fieldset>
          {!owned && (
            <>
              <fieldset>
                <legend>Plan to buy it?</legend>
                <div className="segmented">
                  {[true, false].map((v) => (
                    <button
                      key={String(v)}
                      aria-pressed={v === want}
                      onClick={() => setWant(v)}
                    >
                      {v ? "Yes, add to wishlist" : "No plans yet"}
                    </button>
                  ))}
                </div>
              </fieldset>
              {want && (
                <label>
                  Purchase priority{" "}
                  <small>
                    {
                      [
                        "",
                        "Low",
                        "Casual",
                        "Interested",
                        "High",
                        "Top priority",
                      ][priority]
                    }{" "}
                    · {priority}/5
                  </small>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    value={priority}
                    onChange={(e) => setPriority(Number(e.target.value))}
                  />
                </label>
              )}
            </>
          )}
          <fieldset>
              <legend>Reading status</legend>
              <div className="segmented">
                {(["Unread", "Reading", "Finished"] as Status[]).map((s) => (
                  <button
                    key={s}
                    aria-pressed={s === status}
                    onClick={() => {setStatus(s);if(s==="Unread")setPage("");if(s==="Finished"&&total)setPage(total)}}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </fieldset>
            <details className="progress-fields">
              <summary>Reading progress <span>{page ? "Page " + page + (total ? " / " + total : "") : "Add bookmark"}</span></summary>
              <div className="page-fields">
                <label>Current page<input type="number" inputMode="numeric" min="0" max={total || 99999} value={page} placeholder="0"
                  onChange={e=>{setPage(e.target.value);if(Number(e.target.value)>0)setStatus("Reading")}}/></label>
                <label>Total pages<input type="number" inputMode="numeric" min="1" max="99999" value={total} placeholder="Optional"
                  onChange={e=>setTotal(e.target.value)}/></label>
              </div>
              <small>Moving your bookmark forward logs today as a reading day.</small>
            </details>
          <details className="progress-fields">
            <summary>Your rating, tags &amp; place <span>{rating ? rating + " / 5" : "Rate this book"}</span></summary>
            <div className="rate-row" role="radiogroup" aria-label="Your rating">
              {[0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5].map((v) => (
                <button key={v} type="button" role="radio" aria-checked={rating === v} aria-label={v + " of 5 stars"}
                  className={rating >= v ? "on" : ""} onClick={() => setRating(rating === v ? 0 : v)}><Star size={16}/></button>
              ))}
              {rating > 0 && <button type="button" className="quiet" onClick={() => setRating(0)}>Clear</button>}
            </div>
            <label>Tags <small>comma separated</small><input value={tagsText} maxLength={400} onChange={(e) => setTagsText(e.target.value)} placeholder="sci-fi, gifts, summer-2026"/></label>
            <label>Shelf or box location<input value={location} maxLength={200} onChange={(e) => setLocation(e.target.value)} placeholder="Bedroom shelf, Box 3"/></label>
          </details>
          <details className="progress-fields">
            <summary>Lending <span>{lentTo ? "Lent to " + lentTo : borrowedFrom ? "Borrowed from " + borrowedFrom : "Not lent out"}</span></summary>
            <label>Borrowed from<input value={borrowedFrom} maxLength={200} onChange={(e) => setBorrowedFrom(e.target.value)} placeholder="Who lent it to you?"/></label>
            <label>Lent to<input value={lentTo} maxLength={200} onChange={(e) => setLentTo(e.target.value)} placeholder="Who has your copy?"/></label>
            {lentTo.trim() && <label>Due back<input type="date" value={dueBack} onChange={(e) => setDueBack(e.target.value)}/></label>}
          </details>
          <details className="progress-fields">
            <summary>Edition details</summary>
            <label>Title<input value={editTitle} maxLength={300} onChange={(e) => setEditTitle(e.target.value)}/></label>
            <label>Author<input value={editAuthor} maxLength={220} onChange={(e) => setEditAuthor(e.target.value)}/></label>
            <label>Cover URL<input value={editCover} maxLength={2000} inputMode="url" onChange={(e) => setEditCover(e.target.value)} placeholder="https://…"/></label>
            <small>ISBN {book.isbn} identifies this edition and can’t change.</small>
          </details>
          <details className="reason-fields" key={String(owned)} open={!owned || !!entry?.reason}>
            <summary>Why I saved this book</summary>
            <label><span className="sr-only">Why I saved this book</span>
              <textarea rows={2} maxLength={600} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Who recommended it? What caught your eye?"/>
            </label>
          </details>
          {error && (
            <p role="alert" className="notice">
              {error}
            </p>
          )}
          <button
            className="primary full"
            disabled={busy}
            onClick={() => void submit()}
          >
            <Save />
            {busy ? "Saving…" : entry ? "Save changes" : "Add to my library"}
          </button>
          {entry && (confirmRemove ? <div className="removal"><p>Remove this book, its notes and its reading logs?</p><div className="button-row"><button className="danger" disabled={busy} onClick={async()=>{setBusy(true);try{await remove()}catch(e){setError(message(e))}finally{setBusy(false)}}}>Remove book</button><button className="secondary" onClick={()=>confirm(false)}>Keep book</button></div></div> : <button className="remove-link" onClick={()=>confirm(true)}>Remove from library</button>)}
        </>
      ) : (
        <NoteForm isbn={book.isbn} notes={notes} noteId={noteId} drafts={drafts} save={addNote} remove={removeNote} />
      )}
    </>
  );
}
export function BookmarkEditor({book, save}: {book: Entry; save: (progress: ReturnType<typeof bookmark>) => Promise<void>}) {
  const [page,setPage] = useState(book.currentPage?.toString() ?? "");
  const [total,setTotal] = useState(book.totalPages?.toString() ?? "");
  const [busy,setBusy] = useState(false),[error,setError] = useState("");
  return <><div className="dialog-icon"><Bookmark/></div><h2 id="dialog-title">Update bookmark</h2>
    <div className="bookmark-edition"><span className="thumb"><Cover book={book}/></span><div><strong>{book.title}</strong><small>{book.author}</small></div></div>
    <form onSubmit={async e => {
      e.preventDefault();if (busy || !page) return;setBusy(true);setError("");
      try {await save(bookmark(page,total,"Reading"));}
      catch (err) {setError(message(err));}finally {setBusy(false);}
    }}>
      <div className="page-fields"><label>Current page<input autoFocus type="number" inputMode="numeric" min="0" max={total || 99999} required value={page} onFocus={e=>e.target.select()} onChange={e=>setPage(e.target.value)}/></label>
        <label>Total pages<input type="number" inputMode="numeric" min="1" max="99999" value={total} placeholder="Optional" onChange={e=>setTotal(e.target.value)}/></label></div>
      <p className="field-hint">{Number(page)>0 && total && Number(page)===Number(total) ? "Saving the last page marks this book finished." : "Moving forward logs today as a reading day."}</p>
      {error && <p role="alert" className="notice">{error}</p>}
      <button className="primary full" disabled={busy || !page}><Bookmark/>{busy ? "Saving…" : "Save bookmark"}</button>
    </form></>;
}
async function pageImage(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return pageJpeg(image, image.naturalWidth, image.naturalHeight);
  } finally {
    URL.revokeObjectURL(url);
  }
}
function NoteForm({
  isbn,
  notes,
  noteId, drafts,
  save,
  remove,
}: {
  isbn: string;
  notes: Note[];
  noteId?: string;
  drafts: Map<string,NoteDraft>;
  save: (note: Note, original?: Note) => Promise<void>;
  remove: (note: Note) => Promise<void>;
}) {
  const [text, setText] = useState(drafts.get(isbn)?.text ?? ""),
    [photo, setPhoto] = useState(drafts.get(isbn)?.photo ?? ""),
    [page,setPage] = useState(drafts.get(isbn)?.page ?? ""),
    [emoji, setEmoji] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const [editing, edit] = useState<Note | undefined>();
  const [deleting, requestDelete] = useState("");
  const [focusId,setFocusId] = useState(noteId);
  const pinned = notes.find(note=>note.id === focusId);
  const draft = useRef<NoteDraft>({text:"", photo:"",page:""});
  useLayoutEffect(() => {
    if (editing) return;
    if (text || photo || page) drafts.set(isbn,{text,photo,page});
    else drafts.delete(isbn);
  },[drafts,isbn,text,photo,page,editing]);
  useEffect(() => {
    if (editing) {composer.current?.focus();composer.current?.scrollIntoView({block:"center"});}
  },[editing]);
  function reset() {
    setText(editing ? draft.current.text : "");setPhoto(editing ? draft.current.photo : "");
    setPage(editing ? draft.current.page : "");
    edit(undefined);setEmoji(false);setCapturing(false);setError("");
    draft.current={text:"",photo:"",page:""};
  }
  function startEditing(note: Note) {
    if(!editing)draft.current={text,photo,page};
    edit(note);setText(note.text);setPhoto(note.photo || "");setPage(note.page?.toString() ?? "");setError("");requestDelete("");
  }
  async function pick(f?: File) {
    if (!f) return;
    setLoading(true);
    setError("");
    try {
      setPhoto(await pageImage(f));
    } catch {
      setError(
        "This image could not be opened. Choose a JPG, PNG, or WebP image.",
      );
    } finally {
      setLoading(false);
      if (file.current) file.current.value = "";
    }
  }
  return (
    <>
      {pinned && !editing && <div className="note-location"><h3>Saved note</h3><button className="quiet" onClick={()=>setFocusId(undefined)}>All notes </button></div>}
      {(!pinned || editing) && <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy || loading || capturing || (!text.trim() && !photo)) return;
          setBusy(true);
          setError("");
          try {
            const sourcePage = page === "" ? undefined : Number(page);
            if (sourcePage !== undefined && (!Number.isInteger(sourcePage) || sourcePage < 1 || sourcePage > 99999)) throw Error("Use a page number between 1 and 99999.");
            await save({
              isbn,
              id: editing?.id ?? crypto.randomUUID(),
              text: text.trim(),
              photo: photo || undefined,
              page: sourcePage,
              created: editing?.created ?? Date.now(),
              ...(editing ? {edited:Date.now()} : {}),
            }, editing);
            reset();
          } catch (e) {
            setError(message(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          {editing ? "Edit note" : "New note"}
          <textarea
            ref={composer}
            disabled={busy}
            maxLength={12000}
            placeholder="A line worth keeping…"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <label className="note-page-field">Page number <small>Optional</small>
          <input type="number" min="1" max="99999" inputMode="numeric" disabled={busy} value={page} onChange={e=>setPage(e.target.value)} aria-label="Note page number"/>
        </label>
        {photo && (
          <div className="photo-preview">
            <img src={photo} alt="Page ready to attach" />
            <button
              type="button"
              className="icon-button"
              aria-label="Remove attachment"
              onClick={() => setPhoto("")}
            >
              <X />
            </button>
          </div>
        )}
        <div className="note-tools">
          <button
            type="button"
            className="icon-button"
            disabled={busy}
            aria-label="Choose an emoji"
            aria-expanded={emoji}
            onClick={() => setEmoji(!emoji)}
          >
            <Smile />
          </button>
          <button
            type="button"
            className="quiet"
            disabled={loading}
            onClick={() => setCapturing(true)}
          >
            <Camera />
            Scan page
          </button>
          <button
            type="button"
            className="quiet"
            disabled={loading}
            onClick={() => file.current?.click()}
          >
            <ImagePlus />
            Photo
          </button>
        </div>
        {emoji && (
          <div className="emojis">
            {["📖", "✨", "💭", "❤️", "🌿", "✍️", "🔖", "🔥"].map((v) => (
              <button
                type="button"
                key={v}
                onClick={() => {
                  setText((t) => t + v);
                  setEmoji(false);
                }}
              >
                {v}
              </button>
            ))}
          </div>
        )}
        {capturing && (
          <PageCapture
            cancel={() => setCapturing(false)}
            attach={(image) => {
              setPhoto(image);
              setCapturing(false);
            }}
          />
        )}
        <input
          ref={file}
          type="file"
          hidden
          accept="image/*"
          onChange={(e) => void pick(e.target.files?.[0])}
        />
        {error && (
          <p role="alert" className="notice">
            {error}
          </p>
        )}
        <button
          className="primary full"
          disabled={busy || loading || capturing || (!text.trim() && !photo)}
        >
          {loading ? "Preparing photo…" : busy ? "Saving…" : editing ? "Save edited note" : "Save note"}
        </button>
        {editing && <button type="button" className="quiet full" disabled={busy || loading} onClick={reset}>Cancel editing</button>}
      </form>}
      {pinned && !editing && error && <p className="notice" role="alert">{error}</p>}
      {(pinned ? editing ? [] : [pinned] : notes).map((n) => (
        <article className="note" key={n.id}>
          <small>
            {new Date(n.created).toLocaleDateString(undefined, {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
            {n.page && <span className="note-page">Page {n.page}</span>}
          </small>
          {n.text && <p>{n.text}</p>}
          {n.photo && <img src={n.photo} alt="Saved book page" />}
          <div className="note-tools note-actions">
            {deleting === n.id ? <>
              <span>Delete this note?</span>
              <button className="quiet" disabled={busy} onClick={() => requestDelete("")}>Keep note</button>
              <button className="remove-link" disabled={busy} onClick={async () => {
                setBusy(true);setError("");
                try {await remove(n);if(editing?.id===n.id)reset();requestDelete("")}
                catch(e){setError(message(e))}finally{setBusy(false)}
              }}>Confirm delete</button>
            </> : <>
              <button className="quiet" disabled={busy || loading || capturing || !!editing} onClick={()=>startEditing(n)}><Pencil size={15}/>Edit note</button>
              <button className="quiet" disabled={busy || loading || capturing} onClick={()=>requestDelete(n.id)}><Trash2 size={15}/>Delete note</button>
            </>}
          </div>
        </article>
      ))}
    </>
  );
}
