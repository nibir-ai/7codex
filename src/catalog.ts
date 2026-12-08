import {projectUrl,publicKey} from "./project";
import { cachedBook, cacheBook } from "./storage";
import { isbn as normalizeISBN } from "./core";
import type { Book } from "./types";
const picks = [
  [
    "9780593652886",
    "The Creative Act",
    "Rick Rubin",
    "Creativity",
    "A music producer explores how attention, patience and daily practice can turn ordinary experiences into creative work.",
  ],
  [
    "9780375704024",
    "Norwegian Wood",
    "Haruki Murakami",
    "Fiction",
    "In 1960s Tokyo, a young man navigates first love and friendship while trying to understand the people he has lost.",
  ],
  [
    "9780525559474",
    "The Midnight Library",
    "Matt Haig",
    "Fantasy",
    "Between life and death, Nora finds a library whose books let her step into the lives she might have lived.",
  ],
  [
    "9781571313560",
    "Braiding Sweetgrass",
    "Robin Wall Kimmerer",
    "Nature",
    "A botanist brings plant science into conversation with Potawatomi teachings about reciprocity and caring for the living world.",
  ],
  [
    "9780735211292",
    "Atomic Habits",
    "James Clear",
    "Nonfiction",
    "A practical look at how small changes in routine, environment and identity can shape lasting habits.",
  ],
  [
    "9780441172719",
    "Dune",
    "Frank Herbert",
    "Science fiction",
    "On a desert planet, Paul Atreides becomes entangled in a struggle over the resource that connects an empire.",
  ],
  [
    "9780141439518",
    "Pride and Prejudice",
    "Jane Austen",
    "Classics",
    "Elizabeth Bennet and Mr Darcy reconsider their first impressions as family obligations and social expectations draw them together.",
  ],
  [
    "9780451524935",
    "1984",
    "George Orwell",
    "Classics",
    "In a society built on surveillance and rewritten history, Winston Smith searches for a private life.",
  ],
];
export const catalog: Book[] = picks.map(
  ([isbn, title, author, genre, summary]) => ({
    isbn,
    title,
    author,
    genre,
    summary,
    cover: "/art/" + isbn + ".webp",
  }),
);
type AppleResult = {
  kind?: string;
  trackName?: string;
  artistName?: string;
  description?: string;
  genres?: string[];
  trackViewUrl?: string;
};
function summary(text: string) {
  const fragment = new DOMParser().parseFromString(
    text.replace(/<br\s*\/?\s*>/gi, " "),
    "text/html",
  );
  const clean = (fragment.body.textContent || "").replace(/\s+/g, " ").trim();
  if (clean.length <= 420) return clean;
  const part = clean.slice(0, 417),
    end = part.lastIndexOf(". ");
  return end > 125
    ? part.slice(0, end + 1)
    : part.slice(0, part.lastIndexOf(" ")) + "…";
}
async function json(url: string, signal: AbortSignal, timeoutMs = 5500) {
  const timeout = new AbortController();
  const stop = () => timeout.abort();
  if (signal.aborted) throw new DOMException("Canceled", "AbortError");
  signal.addEventListener("abort", stop, { once: true });
  const timer = setTimeout(stop, timeoutMs);
  try {
    const r = await fetch(url, { signal: timeout.signal, credentials: "omit" });
    if (!r.ok) throw new Error("Catalog unavailable");
    return await r.json();
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
  }
}
type EditionMetadata = {isbn?: string; title?: string; author?: string; summary?: string; cover?: string; source?: string; genre?: string; pageCount?: number};
export async function searchEditions(query: string, signal: AbortSignal, market = "IN"): Promise<Book[]> {
  const timer = AbortSignal.timeout(11500), request=new AbortController();
  const stop=()=>request.abort();
  if(signal.aborted)throw new DOMException("Canceled","AbortError");
  timer.addEventListener("abort",stop,{once:true});signal.addEventListener("abort",stop,{once:true});
  try {
    const response=await fetch(projectUrl+"/functions/v1/book-lookup",{
      method:"POST",headers:{apikey:publicKey,"Content-Type":"application/json"},
      credentials:"omit",body:JSON.stringify({action:"search",query,market}),signal:request.signal,
    });
    if(response.status===429)throw Error("Catalog search has reached its quota. Your library is still searchable.");
    if(!response.ok)throw Error("The online catalog couldn’t be reached. Try again or enter an ISBN.");
    const result=await response.json();
    if(!Array.isArray(result.books))throw Error("The catalog returned an incomplete response.");
    const editions=new Map<string,Book>();
    for(const item of result.books as EditionMetadata[]){
      const id=typeof item.isbn==="string"&&normalizeISBN(item.isbn);
      if(!id||typeof item.title!=="string"||!item.title.trim()||editions.has(id))continue;
      editions.set(id,{isbn:id,title:item.title,author:item.author??"",summary:summary(item.summary??""),
        cover:item.cover,source:item.source,genre:item.genre,totalPages:item.pageCount&&item.pageCount<=99999?item.pageCount:undefined});
    }
    return [...editions.values()];
  } finally {timer.removeEventListener("abort",stop);signal.removeEventListener("abort",stop);}
}
export async function lookup(
  isbn: string,
  signal: AbortSignal,
  refreshSummary = false,
  market = "IN",
): Promise<Book | null> {
  const local =
    catalog.find((b) => b.isbn === isbn) || (await cachedBook(isbn));
  if (local && (local.summary || !refreshSummary)) return local;
  let book: Book | undefined;
  // The hosted lookup verifies the edition and keeps the Google Books key on the server.
  try {
    const timeout = AbortSignal.timeout(9500);
    const controller=new AbortController();
    const stop=()=>controller.abort();
    timeout.addEventListener("abort",stop,{once:true}); signal.addEventListener("abort",stop,{once:true});
    try {
      if(signal.aborted)throw new DOMException("Canceled","AbortError");
      const r=await fetch(projectUrl+"/functions/v1/book-lookup",{method:"POST",headers:{apikey:publicKey,"Content-Type":"application/json"},body:JSON.stringify({isbn,market}),signal:controller.signal});
      if(r.ok){ const b=await r.json();
        if(b.editionStatus==="CONFLICT")return null;
        if(b.isbn===isbn && b.title && b.editionStatus==="CONFIRMED"){
          book={isbn,title:b.title,author:b.author||"",summary:summary(b.summary||""),cover:b.cover,source:b.source,genre:b.genre,totalPages:Number.isInteger(b.pageCount)&&b.pageCount>0&&b.pageCount<=99999?b.pageCount:undefined};
          if(book.summary){await cacheBook(book).catch(()=>{});return book}
        }
      }
    }finally{timeout.removeEventListener("abort",stop);signal.removeEventListener("abort",stop)}
  }catch{if(signal.aborted)throw new DOMException("Canceled","AbortError")}

  try {
    const data = await json(
      "https://itunes.apple.com/lookup?entity=ebook&isbn=" + isbn,
      signal,
    );
    const match: AppleResult | undefined = data.results?.find(
      (b: AppleResult) => b.kind === "ebook" && b.trackName,
    );
    if (match && book) book.summary=summary(match.description || "");
    else if (match)
      book = {
        isbn,
        title: match.trackName!,
        author: match.artistName || "",
        summary: summary(match.description || ""),
        genre: match.genres?.[0],
        source: "Apple Books",
      };
  } catch {
    if (signal.aborted) throw new DOMException("Canceled", "AbortError");
  }
  if (!book) {
    try {
      const data = await json(
        "https://openlibrary.org/api/books?format=json&jscmd=data&bibkeys=ISBN:" +
          isbn,
        signal,
      );
      const match = data["ISBN:" + isbn];
      if (match?.title) {
        book = {
          isbn,
          title: match.title,
          author: (match.authors || [])
            .map((a: { name: string }) => a.name)
            .join(", "),
          summary: "",
          source: "Open Library",
        };
        const edition = await json(
          "https://openlibrary.org/isbn/" + isbn + ".json",
          signal,
        );
        let desc = edition.description;
        if (!desc && /^\/works\/OL\d+W$/.test(edition.works?.[0]?.key || ""))
          desc = (
            await json(
              "https://openlibrary.org" + edition.works[0].key + ".json",
              signal,
            )
          ).description;
        if (desc)
          book.summary = summary(
            typeof desc === "string" ? desc : desc.value || "",
          );
      }
    } catch {
      if (signal.aborted) throw new DOMException("Canceled", "AbortError");
    }
  }
  if (book) {
    await cacheBook(book).catch(() => {});
    return book;
  }
  return null;
}
